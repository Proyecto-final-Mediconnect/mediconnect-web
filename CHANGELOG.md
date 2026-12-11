# Changelog

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y este proyecto adhiere a [Semantic Versioning](https://semver.org/lang/es/).

## [2.0.0] - 2026-12-11

Primera entrada del archivo: resume lo que hay en la web a esta versión.

### Added

- Cuentas: registro de paciente y profesional, sesión por rol, recuperación de
  contraseña, verificación en dos pasos, consentimiento legal y derechos ARCO
  (ENG-42 a ENG-44, ENG-86, ENG-88, ENG-140, ENG-142).
- Catálogo, perfil público, agenda, reserva, reprogramación y cancelación de
  turnos (ENG-49, ENG-50, ENG-53 a ENG-55, ENG-66, ENG-203 a ENG-208, ENG-237).
- Pagos con MercadoPago: QR, comprobante, desglose, split, conciliación y
  reembolsos (ENG-63, ENG-209, ENG-211 a ENG-213, ENG-253 a ENG-257).
- Videoconsulta con prueba de cámara y cierre del turno (ENG-56, ENG-188,
  ENG-189, ENG-191).
- Historia clínica: carga, correcciones, documentos, resumen IPS, PDF y registro
  de accesos (ENG-58, ENG-59, ENG-100, ENG-164, ENG-165, ENG-246).
- MediPass: pase con QR, vista de emergencia, tarjeta imprimible y control de
  accesos (ENG-76, ENG-135, ENG-149, ENG-176).
- Chat, avisos y reseñas (ENG-69, ENG-70, ENG-80 a ENG-82, ENG-102, ENG-190).
- Reportes del paciente y del profesional (ENG-194 a ENG-198).
- Panel del administrador (ENG-192, ENG-195, ENG-240, ENG-241, ENG-251).

### Security

- CSP y headers del sitio, auditoría de dependencias y escaneo de secretos
  (ENG-166).
- Monitoreo de errores con Sentry (ENG-98).
