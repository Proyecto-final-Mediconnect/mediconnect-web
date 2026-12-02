/**
 * URL del backend. Se declara una sola vez: la leen `apiFetch` (requests con
 * sesión), `apiRequest` (catálogo público) y los pocos endpoints de `auth/` y
 * `mfa/` que llaman a `fetch` directo porque un 401 ahí es "credenciales
 * incorrectas" y no "sesión vencida", así que no deben intentar renovarla.
 */
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL as string;
