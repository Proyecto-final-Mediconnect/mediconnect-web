import { z } from 'zod';
import { emailField } from './emailField';
import { LEGAL_REQUIRED_MESSAGE } from '../../legal/legal';
import { normalizeDni } from '../../patient-profile/types/patientProfile';
import { LICENSE_JURISDICTION_CODES } from '../../../shared/lib/licenseJurisdictions';

/**
 * Validación del registro de profesional (ENG-43).
 * Espeja las reglas del backend: credenciales como el paciente + datos
 * profesionales (nombre, apellido, especialidad y número de matrícula), más el
 * DNI y la jurisdicción de la matrícula (ENG-243): sin los dos no se puede
 * verificar la matrícula en el REFEPS.
 */
export const registerProfessionalSchema = z
  .object({
    email: emailField,
    password: z
      .string()
      .min(8, 'La contraseña debe tener al menos 8 caracteres')
      .regex(/[A-Z]/, 'La contraseña debe incluir al menos una mayúscula')
      .regex(/[0-9]/, 'La contraseña debe incluir al menos un número'),
    passwordConfirmation: z.string().min(1, 'Confirmá la contraseña'),
    firstName: z
      .string()
      .trim()
      .min(2, 'El nombre debe tener al menos 2 caracteres')
      .max(60, 'El nombre es demasiado largo'),
    lastName: z
      .string()
      .trim()
      .min(2, 'El apellido debe tener al menos 2 caracteres')
      .max(60, 'El apellido es demasiado largo'),
    // ENG-252: sale del catálogo (`GET /specialties`) y viaja el id, para que
    // el backend la vincule al crear la cuenta.
    specialtyId: z.string().min(1, 'Elegí tu especialidad'),
    licenseNumber: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9./-]{3,20}$/, 'El número de matrícula no tiene un formato válido'),
    dni: z
      .string()
      .transform(normalizeDni)
      .pipe(
        z.string().regex(/^\d{7,8}$/, 'El DNI debe tener 7 u 8 dígitos (sin puntos ni letras)'),
      ),
    licenseJurisdiction: z.enum(LICENSE_JURISDICTION_CODES, {
      error: 'Elegí la jurisdicción que otorgó tu matrícula',
    }),
    acceptedLegal: z.boolean().refine((v) => v, LEGAL_REQUIRED_MESSAGE),
  })
  .refine((data) => data.password === data.passwordConfirmation, {
    message: 'Las contraseñas no coinciden',
    path: ['passwordConfirmation'],
  });

export type RegisterProfessionalInput = z.infer<typeof registerProfessionalSchema>;

export type RegisterProfessionalResponse = {
  message: string;
};
