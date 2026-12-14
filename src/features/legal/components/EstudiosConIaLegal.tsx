import type { ComponentType, ReactNode } from 'react';

/**
 * ENG-269 — Lo que agregan los textos legales del 14/12/2026: el borrador de
 * historia clínica con IA a partir de un estudio en PDF.
 *
 * Va en un componente y una sección propia de `/legales` para sumarse a los
 * textos de ENG-268 (web#183) sin reescribirlos: cubre lo de términos (el
 * borrador no es un diagnóstico), lo de privacidad (qué se procesa, quién,
 * dónde y cuánto tiempo) y el consentimiento aparte, que se da en Privacidad.
 * El texto que acepta el paciente es el del backend
 * (`src/study-drafts/study-consent.ts`): si cambia uno, revisar el otro.
 */
export function EstudiosConIaLegal({
  Subtitulo,
}: {
  Subtitulo: ComponentType<{ children: ReactNode }>;
}) {
  return (
    <>
      <p>
        Los profesionales que te atienden pueden pedir que una inteligencia artificial lea un
        estudio en PDF que subiste y les arme un borrador con los resultados, para no copiarlos a
        mano. <strong>Solo si lo autorizás</strong>, aparte de los demás textos, desde Privacidad.
      </p>

      <Subtitulo>Qué se procesa y quién</Subtitulo>
      <ul>
        <li>
          Solo el texto del PDF (no el archivo), sin el encabezado ni el pie, y con tu nombre, tu
          DNI y tus otros datos identificatorios reemplazados antes de enviarlo. El profesional ve
          ese texto y confirma el envío.
        </li>
        <li>
          Lo procesa Anthropic (Estados Unidos). Es una transferencia internacional de datos de
          salud a un país que no figura entre los de protección adecuada según la Ley 25.326 (art.
          12): por eso necesita tu consentimiento expreso, que se pide aparte.
        </li>
        <li>
          El texto y el borrador se guardan cifrados con tu clave, y cada paso queda registrado.
        </li>
      </ul>

      <Subtitulo>El borrador no es un diagnóstico</Subtitulo>
      <p>
        El profesional lo compara con el PDF, lo corrige y lo firma. Solo entonces pasa a tu
        historia clínica, marcado como extraído de tu documento con IA y revisado por quien lo
        firmó. La responsabilidad por lo que se asienta es del profesional.
      </p>

      <Subtitulo>Cuánto tiempo</Subtitulo>
      <p>
        El texto que se sacó del PDF y el borrador se borran cuando el profesional lo firma o lo
        descarta, o a los 30 días si queda sin terminar. Lo firmado es parte de tu historia clínica
        y se conserva por el plazo de la Ley 26.529 (art. 18).
      </p>

      <Subtitulo>Tu decisión</Subtitulo>
      <p>
        Es opcional: si no lo autorizás, tus estudios se ven igual que siempre. Podés retirarlo
        cuando quieras desde Privacidad; los borradores que no se firmaron se descartan.
      </p>
    </>
  );
}
