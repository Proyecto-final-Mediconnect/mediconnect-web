# MediConnect · Web

Aplicación web de MediConnect, plataforma de teleconsultas médicas. La usan los
pacientes (buscar profesionales, reservar y pagar turnos, videoconsulta, MediPass,
historia clínica), los profesionales (agenda, turnos, pacientes, cobros, reseñas)
y los administradores (validación de matrículas y gestión de profesionales).

- **Producción:** https://mediconnect-web-bigz.onrender.com
- **Backend:** repo `mediconnect-backend` (NestJS). La web no habla con la base:
  todo pasa por la API.
- **Documentación funcional y ADRs:** repo `mediconnect-docs`.

## Stack

React 19 + TypeScript, Vite, React Router, TanStack Query, Tailwind CSS,
Vitest + Testing Library. Videoconsulta con Daily (`@daily-co/daily-js`),
monitoreo con Sentry. Gestor de paquetes: **pnpm**.

## Correr en local

```bash
pnpm install --frozen-lockfile
cp .env.example .env      # completar las variables (ver abajo)
pnpm dev                  # http://localhost:5173
```

Necesita el backend corriendo (por defecto en `http://localhost:3000`).

| Script                              | Qué hace                                   |
| ----------------------------------- | ------------------------------------------ |
| `pnpm dev`                          | Servidor de desarrollo con HMR             |
| `pnpm build`                        | Typecheck + build de producción en `dist/` |
| `pnpm lint`                         | ESLint                                     |
| `pnpm typecheck`                    | `tsc` sin emitir                           |
| `pnpm test` / `pnpm test:run`       | Vitest en modo watch / una sola corrida    |
| `pnpm format` / `pnpm format:check` | Prettier                                   |

## Variables de entorno

Todas las `VITE_*` son **de build**: Vite las incrusta en el bundle al compilar.
En producción se cargan en Render y cambiarlas exige volver a desplegar.

| Variable                  | Obligatoria | Para qué                                         |
| ------------------------- | ----------- | ------------------------------------------------ |
| `VITE_API_BASE_URL`       | Sí          | URL del backend                                  |
| `VITE_SUPABASE_URL`       | Sí          | Proyecto de Supabase (autenticación)             |
| `VITE_SUPABASE_ANON_KEY`  | Sí          | Clave pública de Supabase                        |
| `VITE_SENTRY_DSN`         | No          | Sin DSN, Sentry queda inactivo                   |
| `VITE_SENTRY_ENVIRONMENT` | No          | `development` / `staging` / `production`         |
| `VITE_SENTRY_RELEASE`     | No          | Debe coincidir con el release de los source maps |

`SENTRY_AUTH_TOKEN` (sin prefijo `VITE_`, es secreto) solo se define en el entorno
de build para subir los source maps.

## Estructura

```
src/
├── App.tsx          Rutas
├── main.tsx         Punto de entrada (QueryClient, Router, Sentry)
├── features/        Un módulo por dominio: appointments, catalog, chat,
│                    clinical-records, medipass, payments, schedule, video, …
│   └── <feature>/   api/ · components/ · hooks/ · lib/ · types/
├── pages/           Una página por ruta; arman los componentes de las features
├── shared/          api/ (cliente HTTP), config/, hooks/, lib/, ui/
└── test/            setup de Vitest, stubs y fixtures
```

La lógica de negocio va en `lib/` como funciones puras y se testea sin montar
React; los componentes solo la consumen. Las reglas que define el backend (por
ejemplo, la política de cancelación o el horizonte de reserva) llegan por
`shared/config/publicConfig` en lugar de repetirse acá.

## Rutas principales

| Ruta                                                       | Quién                  | Pantalla                                      |
| ---------------------------------------------------------- | ---------------------- | --------------------------------------------- |
| `/`                                                        | Público                | Landing                                       |
| `/profesionales`, `/profesionales/:id`                     | Público                | Catálogo y perfil público                     |
| `/ingresar`, `/registro`, `/registro/profesional`          | Público                | Ingreso y registro                            |
| `/medipass/emergencia`                                     | Público                | Vista de emergencia del MediPass (con código) |
| `/paciente`, `/profesional`, `/admin`                      | Con sesión             | Panel según el rol                            |
| `/mis-turnos`, `/turnos/:id/…`                             | Paciente y profesional | Turnos, pago, videoconsulta                   |
| `/mensajes`                                                | Paciente y profesional | Chat                                          |
| `/medipass`, `/mi-historia-clinica`                        | Paciente               | MediPass e historia clínica                   |
| `/profesional/agenda`, `/pacientes`, `/cobros`, `/resenas` | Profesional            | Gestión del profesional                       |
| `/admin/profesionales`, `/admin/matriculas`                | Administrador          | Gestión de la plataforma                      |

La lista completa está en `src/App.tsx`. Las rutas con sesión pasan por
`RequireAuth`, que manda al login y después devuelve a la pantalla pedida.

## CI y despliegue

- **CI** (`.github/workflows/ci.yml`): lint, typecheck, tests y build en cada PR.
  Tiene que estar en verde para mergear.
- **Deploy** (`deploy-production.yml`): cuando CI pasa en `main`, dispara el
  deploy hook del static site en Render. La configuración esperada del servicio
  está documentada en `render.yaml`.
- **Seguridad** (`security.yml`): `pnpm audit` de dependencias de producción.

## Convenciones

- Ramas `usuario/eng-XXX-descripcion`, PR chico con el ticket de Linear en el
  título, revisión de otro integrante antes de mergear.
- Textos de la interfaz en español rioplatense (voseo).
