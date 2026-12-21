import { useEffect, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { LEGAL_VERSION_LABEL } from '../features/legal/legal';
import { PUBLIC_SHELL, PublicHeader } from '../shared/ui/PublicHeader';
import { usePageTitle } from '../shared/hooks/usePageTitle';

/**
 * Lleva a la sección del fragmento cuando se entra directo con `#privacidad` o
 * `#consentimiento`, que es como la abren los enlaces de la casilla del
 * registro.
 *
 * Hace falta porque la pestaña nueva carga la SPA: cuando el navegador intenta
 * ir al fragmento, React todavía no renderizó las secciones, así que queda
 * arriba de todo. React Router tampoco hace scroll al hash por su cuenta. Los
 * enlaces del índice sí funcionan sin esto, porque la página ya está dibujada.
 */
function useScrollAlHash(): void {
  const { hash } = useLocation();

  useEffect(() => {
    if (!hash) return;
    document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
}

/**
 * Términos y condiciones, política de privacidad y consentimiento para el
 * tratamiento de datos de salud (ENG-140).
 *
 * Pública y sin sesión: se tiene que poder leer **antes** de crear la cuenta, y
 * los enlaces del registro la abren en otra pestaña.
 *
 * ⚠️ Si cambia el contenido, hay que subir `LEGAL_VERSION` acá y en el backend:
 * es lo que hace que a quien ya aceptó se le vuelvan a pedir los textos nuevos.
 */
export function LegalPage() {
  // ENG-303: la pestaña dice dónde está, no solo «MediConnect».
  usePageTitle('Términos y privacidad');
  useScrollAlHash();

  return (
    <div className="min-h-svh bg-surface">
      <PublicHeader />

      <main className={`${PUBLIC_SHELL} pb-[88px] pt-10`}>
        <div className="max-w-[720px]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            Legales · versión del {LEGAL_VERSION_LABEL}
          </p>
          <h1 className="font-display mt-2.5 text-[32px] leading-[1.1] text-brand-deep lg:text-[40px]">
            Términos, privacidad y consentimiento
          </h1>
          <p className="mt-4 rounded-[10px] border border-brand/30 bg-surface-teal px-4 py-3 text-[13px] leading-[1.7] text-brand-deep">
            MediConnect es el proyecto final de un grupo de estudiantes de Ingeniería en Sistemas de
            la UTN, Facultad Regional Córdoba. Estos textos describen cómo funcionaría el servicio y
            cómo trata tus datos; no reemplazan el asesoramiento legal que necesitaría una puesta en
            producción comercial.
          </p>

          <nav aria-label="Secciones" className="mt-6">
            <ol className="flex flex-wrap gap-2 text-[13px] font-semibold">
              <Indice href="#terminos">Términos y condiciones</Indice>
              <Indice href="#privacidad">Política de privacidad</Indice>
              <Indice href="#consentimiento">Consentimiento de datos de salud</Indice>
            </ol>
          </nav>

          <Seccion id="terminos" titulo="Términos y condiciones">
            <Subtitulo>Qué es MediConnect</Subtitulo>
            <p>
              MediConnect es una plataforma que conecta pacientes con profesionales de la salud para
              reservar turnos, hacer videoconsultas y llevar la historia clínica en un solo lugar.
              MediConnect no presta servicios médicos: la atención la brinda cada profesional, bajo
              su responsabilidad y su matrícula.
            </p>

            <Subtitulo>No es para urgencias</Subtitulo>
            <p>
              La videoconsulta no reemplaza la atención presencial ni de emergencia. Ante una
              urgencia, llamá al 107 o acercate a la guardia más cercana.
            </p>

            <Subtitulo>Tu cuenta</Subtitulo>
            <p>
              Sos responsable de que los datos que cargás sean ciertos y de mantener tu contraseña
              en secreto. Para registrarte tenés que ser mayor de 18 años.
            </p>

            <Subtitulo>Profesionales</Subtitulo>
            <p>
              Solo aparecen en el catálogo los profesionales cuya matrícula verificamos. Cada uno
              define su precio, su agenda y su política de cancelación, que se muestran antes de
              reservar.
            </p>

            <Subtitulo>Pagos</Subtitulo>
            <p>
              Las consultas se pagan con MercadoPago. MediConnect no ve ni guarda los datos de tu
              tarjeta: se cargan del lado de MercadoPago. Un turno queda confirmado cuando
              MercadoPago nos avisa que el pago se acreditó.
            </p>

            <Subtitulo>Cambios</Subtitulo>
            <p>
              Si cambiamos estos textos, te vamos a pedir que los vuelvas a aceptar antes de seguir
              usando la app.
            </p>
          </Seccion>

          <Seccion id="privacidad" titulo="Política de privacidad">
            <Subtitulo>Qué datos guardamos</Subtitulo>
            <ul>
              <li>
                De tu cuenta: email, nombre, apellido, rol (paciente o profesional) y, si los
                cargás, DNI, fecha de nacimiento y teléfono.
              </li>
              <li>
                Si sos profesional: matrícula, jurisdicción, DNI, especialidad, foto y la cuenta de
                MercadoPago donde cobrás.
              </li>
              <li>De tus turnos: fecha, profesional, estado, pago y reseñas.</li>
              <li>
                De tu salud: la historia clínica que escriben los profesionales que te atienden, los
                estudios y documentos que subís, los datos de tu MediPass (alergias, condiciones,
                medicación, grupo sanguíneo y contacto de emergencia) y los mensajes y archivos del
                chat con tus profesionales.
              </li>
              <li>
                Si aceptás grabar una videoconsulta: el audio, su transcripción y el resumen clínico
                que se arma a partir de ella.
              </li>
              <li>Quién accedió a tu historia clínica y a tu MediPass, y cuándo.</li>
            </ul>

            <Subtitulo>Para qué los usamos</Subtitulo>
            <p>
              Solo para darte el servicio: gestionar tus turnos y pagos, verificar la matrícula de
              los profesionales, que tus profesionales vean tu historia clínica, avisarte de tus
              turnos y mensajes (por mail, notificación en el celular o dentro de la app), y que
              puedas compartir tu MediPass cuando lo decidas. No los vendemos ni los usamos para
              publicidad.
            </p>

            <Subtitulo>Resúmenes de consulta con inteligencia artificial</Subtitulo>
            <p>
              Solo si lo aceptás antes de cada videoconsulta, se graba el audio (no el video) para
              transcribirlo y armar un borrador de resumen clínico. Tu voz se graba desde tu
              dispositivo y también desde la computadora del profesional, tal como le llega por la
              llamada, y se usa una sola de las dos. Antes de generar el resumen se quitan tu nombre
              y tus datos identificatorios. El borrador no es un diagnóstico: el profesional lo
              revisa y corrige, y solo pasa a tu historia clínica si lo valida.
            </p>

            <Subtitulo>Quién puede verlos</Subtitulo>
            <ul>
              <li>Vos, siempre.</li>
              <li>Los profesionales con los que tuviste o tenés un turno, solo para atenderte.</li>
              <li>
                Quien escanee tu MediPass, solo con el código que vos generás, por un tiempo
                limitado y dejando registro del acceso. Podés cortar el acceso cuando quieras.
              </li>
              <li>
                Los proveedores que hacen funcionar la plataforma, solo en lo necesario para prestar
                el servicio:
                <ul className="mt-1.5">
                  <li>Supabase (Brasil): base de datos, archivos e inicio de sesión.</li>
                  <li>Render y Cloudflare: alojamiento y red del servidor y de la web.</li>
                  <li>Daily (Estados Unidos): videollamadas.</li>
                  <li>MercadoPago (Argentina): pagos.</li>
                  <li>Resend (Estados Unidos): envío de mails.</li>
                  <li>Expo (Estados Unidos): notificaciones en el celular.</li>
                  <li>Sentry (Estados Unidos): registro de errores técnicos.</li>
                  <li>
                    OpenAI y Anthropic (Estados Unidos): transcripción y resumen de las consultas,
                    solo si aceptaste grabarlas.
                  </li>
                </ul>
              </li>
            </ul>

            <Subtitulo>Datos fuera de la Argentina</Subtitulo>
            <p>
              Algunos de estos proveedores guardan o procesan datos en Brasil y en Estados Unidos,
              países que no figuran entre los de protección adecuada según la Ley 25.326 (art. 12).
              Por eso la transferencia necesita tu consentimiento, que se pide en la sección de
              abajo. Cada proveedor accede solo a lo que necesita para su parte del servicio.
            </p>

            <Subtitulo>Cómo los protegemos</Subtitulo>
            <p>
              Las conexiones van cifradas y cada usuario accede solo a lo que le corresponde. La
              historia clínica, los documentos, los archivos del chat y los audios de las consultas
              se guardan cifrados con una clave propia de cada paciente. La historia clínica no se
              puede modificar ni borrar: una corrección es una entrada nueva que queda a la vista.
              Cada acceso a tu historia clínica queda registrado.
            </p>

            <Subtitulo>Cuánto tiempo</Subtitulo>
            <ul>
              <li>
                La historia clínica, incluidos los resúmenes que valida el profesional, se conserva
                durante al menos 10 años desde la última atención, como exige la Ley 26.529 (art.
                18), aunque cierres tu cuenta.
              </li>
              <li>
                El audio de una consulta se borra apenas se transcribe, o a las 72 horas si el
                proceso falla. La transcripción se borra 30 días después de que el profesional
                valide o descarte el resumen.
              </li>
              <li>El resto de los datos se conserva mientras tengas la cuenta activa.</li>
            </ul>

            <Subtitulo>Tus derechos</Subtitulo>
            <p>
              Por la Ley 25.326 podés pedir acceso a tus datos, rectificarlos, actualizarlos o
              suprimirlos, salvo la historia clínica, que se tiene que conservar. Tenemos 10 días
              corridos para responder un pedido de acceso y 5 días hábiles para una rectificación o
              supresión. Desde Privacidad podés descargar una copia de tus datos y cerrar tu cuenta.
              La historia clínica es tuya (Ley 26.529, art. 14): podés pedir una copia en cualquier
              momento.
            </p>
            <p>
              La Agencia de Acceso a la Información Pública, en su carácter de órgano de control de
              la Ley 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan
              quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes
              en materia de protección de datos personales.
            </p>
          </Seccion>

          <Seccion
            id="consentimiento"
            titulo="Consentimiento para el tratamiento de datos de salud"
          >
            <p>
              Los datos de salud son datos sensibles (Ley 25.326, arts. 2 y 7), y para tratarlos
              necesitamos tu consentimiento expreso. Al aceptar:
            </p>
            <ul>
              <li>
                Prestás tu consentimiento libre, expreso e informado para que MediConnect guarde y
                trate tus datos de salud con las finalidades de esta política.
              </li>
              <li>
                Autorizás a los profesionales que te atiendan por la plataforma a ver tu historia
                clínica y a agregar entradas.
              </li>
              <li>
                Aceptás que tus datos se transfieran a los proveedores de Brasil y Estados Unidos
                que nombra esta política, solo para prestar el servicio (Ley 25.326, art. 12).
              </li>
              <li>
                Entendés que compartir tu MediPass es decisión tuya en cada caso, y que podés
                revocar un acceso en cualquier momento.
              </li>
            </ul>
            <p>
              Grabar una videoconsulta es aparte y opcional: te lo preguntamos antes de cada
              consulta, con el detalle de qué se graba y quién lo procesa, y podés cambiar tu
              decisión hasta que empiece. Si no aceptás, la consulta se hace igual. Podés retirar
              este consentimiento cuando quieras cerrando tu cuenta; eso no borra la historia
              clínica, que se conserva por el plazo legal.
            </p>
          </Seccion>
        </div>
      </main>
    </div>
  );
}

function Indice({ href, children }: { href: string; children: ReactNode }) {
  return (
    <li>
      <a
        href={href}
        className="inline-block rounded-full border border-line bg-white px-3.5 py-1.5 text-brand-deep hover:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        {children}
      </a>
    </li>
  );
}

function Seccion({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titulo`}
      className="mt-10 scroll-mt-24 border-t border-line pt-8"
    >
      <h2
        id={`${id}-titulo`}
        className="font-display text-[26px] leading-[1.2] text-brand-deep [text-wrap:balance]"
      >
        {titulo}
      </h2>
      <div className="mt-4 grid gap-3 text-[15px] leading-[1.7] text-ink [&_li]:ml-5 [&_li]:list-disc [&_ul]:grid [&_ul]:gap-1.5">
        {children}
      </div>
    </section>
  );
}

function Subtitulo({ children }: { children: ReactNode }) {
  return <h3 className="mt-3 text-[15px] font-bold text-brand-deep">{children}</h3>;
}
