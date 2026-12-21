import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import {
  dayLabel,
  monthGrid,
  monthOf,
  monthTitle,
  pickRange,
  shiftMonthKey,
} from '../lib/calendar';
import { addDays, rangeLabel, todayAR } from '../lib/dates';

export interface DropdownOption<T extends string> {
  value: T;
  label: string;
}

/*
 * Desplegables de los filtros de los listados (ENG-294). Reemplazan al
 * `<select>` nativo, que se dibuja distinto en cada navegador, pega la flecha
 * contra el borde y abre una lista sin estilo. Los dos comparten el botón
 * (píldora de 40 px, como el buscador) y el panel.
 */

const TRIGGER_BASE =
  'inline-flex h-10 max-w-full items-center gap-2 whitespace-nowrap rounded-full border pl-4 pr-3 text-sm font-semibold text-brand-deep transition-colors hover:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1';
const TRIGGER_IDLE = 'border-line-strong bg-white';
/** Con un valor distinto del de siempre: se ve de un vistazo qué está filtrando. */
const TRIGGER_ACTIVE = 'border-brand bg-surface-teal';

const PANEL =
  'absolute top-full z-30 mt-2 rounded-[14px] border border-line bg-white p-1.5 shadow-[0_16px_36px_-14px_rgba(11,79,108,0.32)]';

const OPTION =
  'flex w-full cursor-pointer items-center justify-between gap-6 rounded-[10px] px-3 py-2 text-left text-sm';

function Chevron({ open, rotate }: { open: boolean; rotate?: 'left' | 'right' }) {
  const giro =
    rotate === 'left' ? 'rotate-90' : rotate === 'right' ? '-rotate-90' : open ? 'rotate-180' : '';
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className={`size-4 shrink-0 text-muted transition-transform ${giro}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m4 6 4 4 4-4" />
    </svg>
  );
}

function Check() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="size-4 shrink-0 text-brand"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m3.5 8.5 3 3 6-7" />
    </svg>
  );
}

/** Cierra el panel al tocar afuera. */
function useClickOutside(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [ref, open, close]);
}

/** El orden no filtra: se ve distinto (sin borde, con ícono) para no confundirlo con un filtro. */
const TRIGGER_SORT =
  'inline-flex h-10 max-w-full items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm text-muted transition-colors hover:bg-white hover:text-brand-deep focus:outline-none focus-visible:ring-2 focus-visible:ring-brand';

function SortIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="size-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 3v10M2.5 10.5 5 13l2.5-2.5M11 13V3M8.5 5.5 11 3l2.5 2.5" />
    </svg>
  );
}

function triggerClass(active: boolean) {
  return `${TRIGGER_BASE} ${active ? TRIGGER_ACTIVE : TRIGGER_IDLE}`;
}

/**
 * Un filtro con opciones fijas (estado, orden…). Se maneja con el teclado como
 * un listbox: flechas, Inicio/Fin, Enter para elegir y Escape para cerrar.
 * `defaultValue` es el valor "sin filtrar": con cualquier otro el botón se
 * resalta.
 */
export function FilterDropdown<T extends string>({
  label,
  value,
  options,
  onChange,
  defaultValue,
  align = 'left',
  variant = 'filter',
}: {
  label: string;
  value: T;
  options: DropdownOption<T>[];
  onChange: (value: T) => void;
  defaultValue?: T;
  align?: 'left' | 'right';
  /** `sort`: para elegir el orden. Dice "Ordenar:" y no se resalta. */
  variant?: 'filter' | 'sort';
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [activo, setActivo] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const elegido = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  const close = () => setOpen(false);
  useClickOutside(root, open, close);

  const abrir = () => {
    setActivo(elegido);
    setOpen(true);
  };

  useEffect(() => {
    if (open) list.current?.focus();
  }, [open]);

  // En una lista larga (pacientes), la opción activa queda a la vista.
  useEffect(() => {
    if (!open) return;
    document.getElementById(`${id}-${activo}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [open, activo, id]);

  const elegir = (i: number) => {
    onChange(options[i].value);
    setOpen(false);
    trigger.current?.focus();
  };

  const onTriggerKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      abrir();
    }
  };

  const onListKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const ultimo = options.length - 1;
    const mover: Record<string, () => number> = {
      ArrowDown: () => Math.min(ultimo, activo + 1),
      ArrowUp: () => Math.max(0, activo - 1),
      Home: () => 0,
      End: () => ultimo,
    };
    if (mover[e.key]) {
      e.preventDefault();
      setActivo(mover[e.key]());
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      elegir(activo);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  const actual = options[elegido];

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${actual.label}`}
        onClick={() => (open ? close() : abrir())}
        onKeyDown={onTriggerKey}
        className={
          variant === 'sort'
            ? TRIGGER_SORT
            : triggerClass(defaultValue !== undefined && value !== defaultValue)
        }
      >
        {variant === 'sort' && <SortIcon />}
        {variant === 'sort' && <span>Ordenar:</span>}
        <span className={`truncate ${variant === 'sort' ? 'font-semibold text-brand-deep' : ''}`}>
          {actual.label}
        </span>
        <Chevron open={open} />
      </button>

      {open && (
        <ul
          ref={list}
          role="listbox"
          aria-label={label}
          tabIndex={-1}
          aria-activedescendant={`${id}-${activo}`}
          onKeyDown={onListKey}
          className={`${PANEL} ${align === 'right' ? 'right-0' : 'left-0'} max-h-[320px] w-max min-w-full max-w-[320px] overflow-y-auto focus:outline-none`}
        >
          {options.map((o, i) => {
            const seleccionada = i === elegido;
            return (
              <li
                key={o.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={seleccionada}
                onClick={() => elegir(i)}
                onMouseEnter={() => setActivo(i)}
                className={`${OPTION} ${i === activo ? 'bg-surface' : ''} ${
                  seleccionada ? 'font-semibold text-brand-deep' : 'text-ink'
                }`}
              >
                {o.label}
                {seleccionada ? <Check /> : <span className="size-4" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const DIAS_SEMANA = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/**
 * Calendario de un mes para elegir un rango: el primer toque marca el
 * comienzo y el segundo el final. Se mueve con las flechas (día y semana) y
 * Re Pág/Av Pág (mes).
 */
function RangeCalendar({
  from,
  to,
  onPick,
  min,
  max,
}: {
  from: string;
  to: string;
  onPick: (day: string) => void;
  min?: string;
  max?: string;
}) {
  const hoy = todayAR();
  const [mes, setMes] = useState(monthOf(from || hoy));
  const [foco, setFoco] = useState(from || hoy);
  const grilla = useRef<HTMLDivElement>(null);
  const moverFoco = useRef(false);

  useEffect(() => {
    if (!moverFoco.current) return;
    moverFoco.current = false;
    grilla.current?.querySelector<HTMLButtonElement>(`[data-dia="${foco}"]`)?.focus();
  }, [foco, mes]);

  const fuera = (d: string) => (min !== undefined && d < min) || (max !== undefined && d > max);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const salto: Record<string, () => string> = {
      ArrowLeft: () => addDays(foco, -1),
      ArrowRight: () => addDays(foco, 1),
      ArrowUp: () => addDays(foco, -7),
      ArrowDown: () => addDays(foco, 7),
      PageUp: () => `${shiftMonthKey(mes, -1)}${foco.slice(7)}`,
      PageDown: () => `${shiftMonthKey(mes, 1)}${foco.slice(7)}`,
    };
    if (!salto[e.key]) return;
    e.preventDefault();
    e.stopPropagation();
    const nuevo = salto[e.key]();
    moverFoco.current = true;
    setFoco(nuevo);
    setMes(monthOf(nuevo));
  };

  const flecha =
    'grid size-8 place-items-center rounded-full text-brand-deep hover:bg-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-brand';

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMes(shiftMonthKey(mes, -1))}
          aria-label="Mes anterior"
          className={flecha}
        >
          <Chevron open={false} rotate="left" />
        </button>
        <p aria-live="polite" className="text-sm font-semibold capitalize text-brand-deep">
          {monthTitle(mes).replace(' de ', ' ')}
        </p>
        <button
          type="button"
          onClick={() => setMes(shiftMonthKey(mes, 1))}
          aria-label="Mes siguiente"
          className={flecha}
        >
          <Chevron open={false} rotate="right" />
        </button>
      </div>

      <div ref={grilla} role="grid" aria-label={monthTitle(mes)} onKeyDown={onKey}>
        <div role="row" className="grid grid-cols-7">
          {DIAS_SEMANA.map((d, i) => (
            <span
              key={i}
              role="columnheader"
              className="py-1 text-center text-[11px] font-semibold uppercase text-muted-soft"
            >
              {d}
            </span>
          ))}
        </div>
        {monthGrid(mes).map((semana) => (
          <div key={semana[0]} role="row" className="grid grid-cols-7">
            {semana.map((dia) => {
              const delMes = monthOf(dia) === mes;
              const extremo = dia === from || dia === to;
              const adentro = from !== '' && to !== '' && dia > from && dia < to;
              const deshabilitado = fuera(dia);
              // La franja del rango une los días: medio fondo en los extremos.
              const franja = adentro
                ? 'bg-surface-teal'
                : from && to && from !== to && dia === from
                  ? 'bg-[linear-gradient(to_right,transparent_50%,var(--color-surface-teal)_50%)]'
                  : from && to && from !== to && dia === to
                    ? 'bg-[linear-gradient(to_left,transparent_50%,var(--color-surface-teal)_50%)]'
                    : '';
              return (
                <div key={dia} role="gridcell" className={`py-0.5 ${franja}`}>
                  <button
                    type="button"
                    data-dia={dia}
                    tabIndex={dia === foco ? 0 : -1}
                    disabled={deshabilitado}
                    aria-label={dayLabel(dia)}
                    aria-pressed={extremo}
                    aria-current={dia === hoy ? 'date' : undefined}
                    onClick={() => {
                      setFoco(dia);
                      onPick(dia);
                    }}
                    className={`mx-auto grid size-9 place-items-center rounded-full text-sm tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-30 ${
                      extremo
                        ? 'bg-brand-deep font-semibold text-white'
                        : adentro
                          ? 'font-semibold text-brand-deep hover:bg-white'
                          : delMes
                            ? 'text-ink hover:bg-surface'
                            : 'text-muted-soft hover:bg-surface'
                    } ${dia === hoy && !extremo ? 'ring-1 ring-inset ring-brand' : ''}`}
                  >
                    {Number(dia.slice(8))}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

const ICONO_CALENDARIO = (
  <svg
    aria-hidden="true"
    viewBox="0 0 16 16"
    className="size-4 shrink-0 text-muted"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
  >
    <rect x="2.5" y="3.5" width="11" height="10" rx="2" />
    <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" />
  </svg>
);

/**
 * Filtro de fecha: pocos atajos ("Hoy", "Esta semana"…) y "Elegir fechas…",
 * que abre en el mismo panel un calendario para marcar el primer y el último
 * día. Así elegir fechas no agrega una fila que desacomoda la barra, y un
 * rango al revés no se puede armar.
 */
export function DateRangeDropdown<T extends string>({
  label,
  value,
  presets,
  customValue,
  from,
  to,
  onPreset,
  onRange,
  defaultValue,
  min,
  max,
  validate,
}: {
  label: string;
  value: T;
  presets: DropdownOption<T>[];
  /** El valor de `value` cuando rige el rango propio. */
  customValue: T;
  from: string;
  to: string;
  onPreset: (value: T) => void;
  onRange: (from: string, to: string) => void;
  defaultValue?: T;
  min?: string;
  max?: string;
  /** Una regla extra del rango (p. ej. un tope de días): el error, o null. */
  validate?: (from: string, to: string) => string | null;
}) {
  const [open, setOpen] = useState(false);
  const [vista, setVista] = useState<'atajos' | 'calendario'>('atajos');
  const [borrador, setBorrador] = useState({ from, to });
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const close = () => setOpen(false);
  useClickOutside(root, open, close);

  const enRango = value === customValue;
  const texto =
    (enRango ? rangeLabel(from, to) : null) ??
    presets.find((p) => p.value === value)?.label ??
    presets[0].label;

  const abrir = () => {
    setBorrador({ from, to });
    setVista(enRango ? 'calendario' : 'atajos');
    setOpen(true);
  };

  useEffect(() => {
    if (!open || !panel.current) return;
    const destino =
      vista === 'calendario'
        ? panel.current.querySelector<HTMLButtonElement>('[data-dia][tabindex="0"]')
        : (panel.current.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ??
          panel.current.querySelector<HTMLButtonElement>('button'));
    destino?.focus();
  }, [open, vista]);

  const cerrarYVolver = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const onPanelKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      cerrarYVolver();
      return;
    }
    if (vista !== 'atajos' || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    const botones = Array.from(
      panel.current?.querySelectorAll<HTMLButtonElement>('[data-atajo]') ?? [],
    );
    const i = botones.indexOf(document.activeElement as HTMLButtonElement);
    if (i === -1) return;
    e.preventDefault();
    const j = e.key === 'ArrowDown' ? Math.min(botones.length - 1, i + 1) : Math.max(0, i - 1);
    botones[j].focus();
  };

  const errorRango =
    borrador.from && validate ? validate(borrador.from, borrador.to || borrador.from) : null;

  const aplicar = () => {
    if (!borrador.from || errorRango) return;
    // Un solo día marcado es un rango de un día.
    onRange(borrador.from, borrador.to || borrador.from);
    cerrarYVolver();
  };

  const guia = !borrador.from
    ? 'Tocá el primer día.'
    : !borrador.to
      ? 'Ahora tocá el último día, o aplicá solo este.'
      : rangeLabel(borrador.from, borrador.to);

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: ${texto}`}
        onClick={() => (open ? close() : abrir())}
        className={triggerClass(defaultValue !== undefined && value !== defaultValue)}
      >
        {ICONO_CALENDARIO}
        <span className="truncate">{texto}</span>
        <Chevron open={open} />
      </button>

      {open && (
        <div
          ref={panel}
          role="dialog"
          aria-label={label}
          onKeyDown={onPanelKey}
          className={`${PANEL} left-0 ${vista === 'calendario' ? 'w-[300px] p-3' : 'w-[240px]'}`}
        >
          {vista === 'atajos' ? (
            <div className="grid">
              {presets.map((p) => {
                const elegido = p.value === value;
                return (
                  <button
                    key={p.value}
                    type="button"
                    data-atajo
                    aria-pressed={elegido}
                    onClick={() => {
                      onPreset(p.value);
                      cerrarYVolver();
                    }}
                    className={`${OPTION} hover:bg-surface focus:bg-surface focus:outline-none ${
                      elegido ? 'font-semibold text-brand-deep' : 'text-ink'
                    }`}
                  >
                    {p.label}
                    {elegido ? <Check /> : <span className="size-4" />}
                  </button>
                );
              })}
              <div className="mx-1.5 my-1 border-t border-line-soft" />
              <button
                type="button"
                data-atajo
                aria-pressed={enRango}
                onClick={() => setVista('calendario')}
                className={`${OPTION} hover:bg-surface focus:bg-surface focus:outline-none ${
                  enRango ? 'font-semibold text-brand-deep' : 'text-ink'
                }`}
              >
                <span className="flex items-center gap-2">
                  {ICONO_CALENDARIO}
                  Elegir fechas…
                </span>
                <Chevron open={false} rotate="right" />
              </button>
            </div>
          ) : (
            <div className="grid gap-3">
              <button
                type="button"
                onClick={() => setVista('atajos')}
                className="inline-flex items-center gap-1 justify-self-start rounded-full py-0.5 pr-2 text-xs font-semibold text-brand-hover hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <Chevron open={false} rotate="left" />
                Atajos
              </button>

              <RangeCalendar
                from={borrador.from}
                to={borrador.to}
                min={min}
                max={max}
                onPick={(dia) => setBorrador((b) => pickRange(b, dia))}
              />

              <p aria-live="polite" className="min-h-5 text-sm font-semibold text-brand-deep">
                {guia}
              </p>
              {errorRango && (
                <p role="alert" className="-mt-2 text-xs font-semibold text-danger">
                  {errorRango}
                </p>
              )}

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setBorrador({ from: '', to: '' })}
                  disabled={!borrador.from}
                  className="rounded-full px-2 py-1.5 text-sm font-semibold text-muted hover:text-brand-deep focus:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40"
                >
                  Borrar
                </button>
                <button
                  type="button"
                  onClick={aplicar}
                  disabled={!borrador.from || Boolean(errorRango)}
                  className="h-9 rounded-full bg-brand-deep px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Aplicar
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
