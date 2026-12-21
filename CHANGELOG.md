# Changelog

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y este proyecto adhiere a [Semantic Versioning](https://semver.org/lang/es/).

## [Unreleased]

### Changed

- Cobros: los mismos nombres en todas las pantallas. "Cobrado" es lo que pagó el paciente (la
  columna "Monto" de Mis cobros pasa a llamarse así), "Neto profesional" lo que le queda al
  profesional y "Cobrado menos reembolsos" el total de Plataforma, que antes decía "Cobrado neto"
  (ENG-279).
- Dinero pendiente: "A liberar" pasa a "Pendiente de liberación". Cada cobro dice cuándo lo
  libera MercadoPago, y Mis cobros aclara que el profesional no tiene que hacer nada. Un cobro
  devuelto entero o con contracargo ya no muestra fecha de liberación. El desglose del neto suma
  también lo que no tiene fecha de MercadoPago, así las partes dan el total (ENG-281).
- Comisiones: "Días hasta la baja del catálogo" pasa a "Plazo para saldar una deuda", con una
  ayuda que explica que el profesional se suspende del catálogo pero su cuenta no se elimina.
  En Deudas, "Dado de baja del catálogo" pasa a "Suspendido del catálogo" (ENG-278).

### Fixed

- Videoconsulta: cuando el profesional finaliza, el paciente sale de la sala y pasa a la pantalla
  de cierre, en vez de quedar en el cartel en inglés de Daily.

### Added

- Cuenta de cobro: la tarjeta muestra el nombre del titular de la cuenta de MercadoPago
  vinculada y su email enmascarado, en vez del número de usuario, que el profesional no reconoce.
  Las cuentas vinculadas antes siguen mostrando el número hasta la próxima renovación del token.
- Historia clínica del paciente: en los PDF que aportó, "Armar borrador con IA". El profesional
  ve el texto con los datos personales tapados y confirma el envío, corrige el borrador comparándolo
  con el PDF (lo que no figura tal cual va resaltado) y lo firma o lo descarta. Solo aparece si
  el backend tiene la función activada.
- Contracargos: en "Mis cobros" y en Recaudación un pago desconocido por el paciente aparece
  como "Contracargo", con el monto tachado, neto 0 y una explicación, y los totales muestran
  cuánto se retuvo. Los avisos de contracargo de la campanita llevan a "Mis cobros" (profesional)
  y al detalle del profesional (administrador) (ENG-260).
- Deudas: sección "Reembolsos para devolver a mano" con los reembolsos que MercadoPago no
  pudo devolver, el mail y el teléfono del paciente, y el botón para registrar la devolución.
  El aviso "Reembolso para devolver a mano" de la campanita lleva a esa sección. Si el
  reembolso ya se había pedido en MercadoPago, la fila y el diálogo piden verificarlo allá
  antes de transferir (ENG-261).
- Avisos al instante en la campanita, por Supabase Realtime, y "Marcar todas como leídas". El contador hace un pulso corto cuando llega un aviso, salvo con `prefers-reduced-motion`. Si el socket no conecta, se sigue consultando cada minuto (ENG-264).

### Changed

- Cuenta de cobro: con turnos pagados con split que todavía se pueden cancelar, no se puede
  desvincular ni cambiar la cuenta de MercadoPago, y la tarjeta explica por qué (ENG-261).
- Turno cancelado del paciente: un reembolso que MercadoPago no pudo devolver dice que se
  devuelve por transferencia y que le escribimos; una vez devuelto, "Te devolvimos $X por
  transferencia" (ENG-261).

### Fixed

- Pago con QR: si el aviso de MercadoPago no confirma el turno, la pantalla de pago igual se
  entera del pago acreditado. Al recargarla con el turno ya pago, lleva a la confirmación en vez
  de ofrecer pagar de nuevo.

## [2.0.0] - 2026-12-12

Primera entrada del archivo: resume todo lo que hay en la web a esta versión,
incluido lo que salió en las ramas `release/1.1.0` y `release/1.2.0`, que no
tuvieron sección propia.

### Added

- Cuentas: registro de paciente y profesional (con especialidad del catálogo, DNI
  y jurisdicción de la matrícula), aviso de email confirmado, sesión por rol,
  recuperación de contraseña, verificación en dos pasos, consentimiento legal y
  derechos ARCO (ENG-42 a ENG-44, ENG-86, ENG-88, ENG-140, ENG-142, ENG-235,
  ENG-243, ENG-252).
- Catálogo, perfil público, agenda, reserva, reprogramación y cancelación de
  turnos, detalle del turno, política de cancelación, estado del reembolso,
  formación del profesional y "Agregar al calendario" (ENG-47, ENG-48, ENG-49,
  ENG-50, ENG-53 a ENG-55, ENG-66, ENG-171, ENG-174, ENG-178, ENG-193,
  ENG-203 a ENG-208, ENG-233, ENG-237).
- Pagos con MercadoPago: QR, comprobante, desglose, conciliación y reembolsos.
  Vinculación de la cuenta del profesional y cobro con split, este último detrás
  de un flag del backend y con prueba piloto (ENG-63, ENG-199, ENG-209, ENG-211
  a ENG-213, ENG-253 a ENG-257).
- Videoconsulta con pago previo, prueba de cámara, datos vitales del paciente y
  cierre del turno (ENG-56, ENG-147, ENG-188, ENG-189, ENG-191).
- Historia clínica: carga, correcciones, documentos, resumen IPS, PDF y registro
  de accesos (ENG-58, ENG-59, ENG-100, ENG-164, ENG-165, ENG-231, ENG-246).
- MediPass: pase con QR, vista de emergencia, tarjeta imprimible, control de
  accesos y entrada del profesional con su cuenta, que muestra la matrícula como
  verificada (ENG-76, ENG-135, ENG-139, ENG-149, ENG-176).
- Chat con adjuntos, "escribiendo" y "Leído", avisos y reseñas con respuesta del
  profesional (ENG-69, ENG-70, ENG-80 a ENG-82, ENG-102, ENG-106, ENG-107,
  ENG-184, ENG-190).
- Reportes del paciente y del profesional (ENG-194 a ENG-198).
- Panel del administrador: matrículas, profesionales, plataforma, recaudación,
  diferencias con MercadoPago, comisiones y avisos de cuentas (ENG-192, ENG-195,
  ENG-240, ENG-241, ENG-251, ENG-253, ENG-254, ENG-258, ENG-259).

### Changed

- Rediseño de la web según el canvas de diseño (ENG-129).
- Las reglas de negocio las informa el backend (ENG-229).
- Las reseñas se publican sin moderación.
- Carga aparte de las pantallas del administrador y de la videoconsulta, y
  caché de assets (en Render los headers se cargan a mano).

### Removed

- Datos inventados del catálogo, del perfil público y de la portada, y del build
  el banco de pruebas de Daily y el juego de la jornada (ENG-150, ENG-151,
  ENG-224, ENG-225).

### Security

- CSP y headers del sitio, auditoría de dependencias y escaneo de secretos
  (ENG-166).
- Monitoreo de errores con Sentry (ENG-98).
