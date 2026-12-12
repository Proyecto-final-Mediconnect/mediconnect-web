/**
 * Iconos del menú lateral.
 *
 * Existen porque la barra se contrae: en 72 píxeles no entra una etiqueta, y sin
 * icono el menú plegado sería una columna de cuadrados iguales. **No reemplazan
 * al texto**, lo acompañan — la etiqueta sigue en el DOM siempre, y es lo que
 * anuncia el lector de pantalla.
 *
 * Son de trazo y usan `currentColor`, así que heredan el color del enlace en cada
 * estado (activo, hover, apagado) sin duplicar la paleta acá. `viewBox` de 24 y
 * trazo de 1.75 en todos: dibujados a distinta escala se ven de distinto peso
 * aunque midan lo mismo.
 */

type IconProps = { className?: string };

const BASE = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

function Svg({ className = '', children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg {...BASE} className={`h-5 w-5 flex-none ${className}`}>
      {children}
    </svg>
  );
}

/** Panel: cuatro módulos, la metáfora habitual de un tablero. */
export function IconPanel(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </Svg>
  );
}

/** Turnos: un calendario. */
export function IconTurnos(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </Svg>
  );
}

/** Historia clínica: una hoja con el pulso, que es la firma de la marca. */
export function IconHistoria(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M6 3h9l4 4v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" />
      <path d="M14 3v5h5" />
      <path d="M8 15h2l1.5-3 2 5 1.5-2h1" />
    </Svg>
  );
}

/**
 * MediPass: el marco de escaneo.
 *
 * Empezó siendo una grilla de cuatro cuadrados, como el QR real, y a 20 px se
 * confundía con el icono del Panel, que también es una grilla de cuatro. Las
 * esquinas de encuadre no se parecen a nada más del menú.
 */
export function IconMediPass(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" />
      <rect x="9" y="9" width="6" height="6" rx="1" />
    </Svg>
  );
}

/** Buscar profesionales: la lupa. */
export function IconBuscar(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </Svg>
  );
}

/** Perfil: una persona. */
export function IconPerfil(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </Svg>
  );
}

/** Privacidad y datos (ENG-86): un escudo con candado. */
export function IconPrivacidad(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 3 5 6v5c0 4.4 3 8.3 7 9.5 4-1.2 7-5.1 7-9.5V6l-7-3Z" />
      <rect x="9.5" y="10.5" width="5" height="4.5" rx="1" />
      <path d="M10.5 10.5V9a1.5 1.5 0 0 1 3 0v1.5" />
    </Svg>
  );
}

/** Agenda: reloj, que es lo que se configura — horarios, no fechas. */
export function IconAgenda(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </Svg>
  );
}

/** Videoconsulta: la cámara. */
export function IconVideo(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="2" y="6" width="13" height="12" rx="2" />
      <path d="m15 11 6-3.5v9L15 13" />
    </Svg>
  );
}

/** Mensajes: un globo de diálogo (ENG-70). */
export function IconMensajes(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-4 3v-3H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" />
      <path d="M8 10h8M8 13h5" />
    </Svg>
  );
}

export function IconResenas(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5Z" />
    </Svg>
  );
}

/** Cobros: un billete, lo que el profesional cobró por sus turnos (ENG-194). */
export function IconCobros(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="3" y="6.5" width="18" height="11" rx="2" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M6.5 9.5v5M17.5 9.5v5" />
    </Svg>
  );
}

/** Deudas: un recibo con el signo menos (ENG-253). */
export function IconDeudas(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2z" />
      <path d="M9 11h6" />
    </Svg>
  );
}

/** Pacientes: dos personas, la lista de pacientes del profesional (ENG-197). */
export function IconPacientes(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5" />
      <path d="M15.5 4.6a3.5 3.5 0 0 1 0 6.8M17.5 13.8c2.3.8 4 3 4 5.7" />
    </Svg>
  );
}

/** Matrículas (ENG-192): una credencial con una tilde, la de la validación. */
export function IconMatriculas(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="8.5" cy="11" r="2" />
      <path d="M5.5 16a3 3 0 0 1 6 0" />
      <path d="m14 12 1.75 1.75L19 10.5" />
    </Svg>
  );
}

/** Plataforma (ENG-195): barras de un gráfico, las métricas de uso. */
export function IconPlataforma(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 20h16" />
      <rect x="5.5" y="11" width="3" height="6" rx="0.5" />
      <rect x="10.5" y="6" width="3" height="11" rx="0.5" />
      <rect x="15.5" y="9" width="3" height="8" rx="0.5" />
    </Svg>
  );
}

/** Comisiones (ENG-258): un signo de porcentaje, lo que cobra la plataforma. */
export function IconComisiones(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M19 5 5 19" />
      <circle cx="7" cy="7" r="2.5" />
      <circle cx="17" cy="17" r="2.5" />
    </Svg>
  );
}
