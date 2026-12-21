import { cuando } from '../../appointments/lib/timeline';
import type { LicenseQueueItem, LicenseRegistryCheck } from '../api/adminApi';
import { useCheckLicenseRegistry } from '../hooks/useAdmin';

/**
 * Lo que dijo el REFEPS de la matrícula (ENG-244, ADR-021), en la cola del
 * administrador. Es evidencia: una coincidencia prueba que la matrícula existe
 * y está habilitada, no que quien se registró sea esa persona.
 */

const DIFERENCIAS: Record<LicenseRegistryCheck['mismatches'][number], string> = {
  MATRICULA: 'no tiene una matrícula con ese número',
  JURISDICCION: 'la matrícula es de otra jurisdicción',
  NO_HABILITADA: 'la matrícula no figura como habilitada',
  ESTADO_DESCONOCIDO: 'la matrícula tiene un estado que no sabemos leer',
  APELLIDO: 'el apellido es otro',
};

const NO_DISPONIBLE: Record<NonNullable<LicenseRegistryCheck['reason']>, string> = {
  // ENG-304: antes «Todavía no tenemos la cuenta de SISA», un texto interno del equipo.
  SIN_CREDENCIALES: 'La consulta automática no está disponible: verificala en el buscador público.',
  SIN_DNI: 'Se registró sin DNI: verificala en el buscador público.',
  AUTENTICACION: 'SISA rechazó la cuenta de MediConnect.',
  CUOTA: 'La cuenta de SISA se quedó sin consultas disponibles.',
  ERROR: 'SISA respondió con un error.',
  TIMEOUT: 'SISA no respondió a tiempo.',
  FORMATO: 'SISA respondió algo que no pudimos leer.',
};

function resumen(check: LicenseRegistryCheck): {
  titulo: string;
  detalle: string;
  tono: 'ok' | 'alerta' | 'neutro';
} {
  switch (check.outcome) {
    case 'COINCIDE':
      return {
        titulo: 'Coincide en el REFEPS',
        detalle:
          'Misma matrícula y jurisdicción, habilitada y con el mismo apellido. Igual confirmá que sea esa persona.',
        tono: 'ok',
      };
    case 'NO_COINCIDE': {
      // El backend puede sumar diferencias que esta versión todavía no conoce.
      const que = check.mismatches
        .map((m) => DIFERENCIAS[m])
        .filter(Boolean)
        .join('; ');
      return {
        titulo: 'No coincide en el REFEPS',
        detalle: `En el REFEPS ${que || 'algo no coincide'}.`,
        tono: 'alerta',
      };
    }
    case 'NO_FIGURA':
      return {
        titulo: 'No figura en el REFEPS',
        detalle:
          'No hay nadie con ese DNI. Puede ser una jurisdicción que no informa al REFEPS: verificala a mano.',
        tono: 'alerta',
      };
    case 'NO_DISPONIBLE':
      return {
        titulo: 'No se pudo consultar el REFEPS',
        detalle: NO_DISPONIBLE[check.reason ?? 'ERROR'] ?? NO_DISPONIBLE.ERROR,
        tono: 'neutro',
      };
  }
}

const TONOS = {
  ok: 'border-brand/30 bg-surface-teal text-brand-deep',
  alerta: 'border-tag-warm-dot/40 bg-tag-warm text-tag-warm-ink',
  neutro: 'border-line bg-surface text-ink',
};

export function RegistryCheck({
  professional,
  canRecheck,
}: {
  professional: LicenseQueueItem;
  /** Solo en las pendientes: en las decididas es historia. */
  canRecheck: boolean;
}) {
  const recheck = useCheckLicenseRegistry();
  const check = professional.registryCheck;
  const { titulo, detalle, tono } = check
    ? resumen(check)
    : {
        titulo: 'Todavía no se consultó el REFEPS',
        detalle: professional.dni ? 'No hay ninguna consulta guardada.' : NO_DISPONIBLE.SIN_DNI,
        tono: 'neutro' as const,
      };
  // Sin DNI no hay con qué consultar. Sin cuenta de SISA sí conviene reintentar:
  // puede haberse cargado después de la última consulta.
  const reintentable = Boolean(professional.dni);
  const accion = recheck.isPending ? 'Consultando…' : 'Consultar de nuevo';

  return (
    <div className={`grid gap-1 rounded-[10px] border px-4 py-3 text-sm ${TONOS[tono]}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{titulo}</p>
        {canRecheck && reintentable && (
          <button
            type="button"
            onClick={() => recheck.mutate(professional.id)}
            disabled={recheck.isPending}
            aria-label={`${accion}: ${professional.firstName} ${professional.lastName}`}
            className="text-sm font-semibold text-brand-hover hover:underline disabled:opacity-60"
          >
            {accion}
          </button>
        )}
      </div>
      {/* Se anuncia al lector de pantalla cuando llega el resultado nuevo. */}
      <div aria-live="polite" className="grid gap-1">
        <p>{detalle}</p>
        {check && (
          <p className="text-[12px] opacity-80">Consultado el {cuando(check.at) ?? check.at}.</p>
        )}
      </div>
      {recheck.isError && (
        <p role="alert" className="text-danger">
          {recheck.error.message}
        </p>
      )}
    </div>
  );
}
