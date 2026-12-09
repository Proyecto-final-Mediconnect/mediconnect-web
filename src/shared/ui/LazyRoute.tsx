import { Suspense, type ReactNode } from 'react';
import { AppShell } from './AppShell';

/**
 * Mientras baja una pantalla de las que se cargan aparte. El `Suspense` va por
 * ruta y no alrededor de toda la app: así el fallback es el marco con el menú
 * (`AppShell`) y no una pantalla en blanco que lo tapa todo. Sin `title` (la
 * ruta de desarrollo, que no lleva menú) queda solo el aviso.
 */
export function LazyRoute({ title, children }: { title?: string; children: ReactNode }) {
  const aviso = (
    <p role="status" aria-live="polite" className="p-6 text-sm text-muted">
      Cargando…
    </p>
  );
  return (
    <Suspense fallback={title === undefined ? aviso : <AppShell title={title}>{aviso}</AppShell>}>
      {children}
    </Suspense>
  );
}
