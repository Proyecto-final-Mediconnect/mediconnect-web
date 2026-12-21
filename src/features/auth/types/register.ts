import { z } from 'zod';
import { emailField } from './emailField';
import { LEGAL_REQUIRED_MESSAGE } from '../../legal/legal';

/** Reglas de la contraseña, iguales a las del backend. Las comparten el
 *  registro y el cambio de contraseña (ENG-142). */
export const passwordField = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .regex(/[A-Z]/, 'La contraseña debe incluir al menos una mayúscula')
  .regex(/[0-9]/, 'La contraseña debe incluir al menos un número');

/**
 * Validación del registro de paciente (ENG-42).
 * Espeja las reglas del backend: email válido, contraseña de al menos
 * 8 caracteres con una mayúscula y un número, y confirmación coincidente.
 */
export const registerPatientSchema = z
  .object({
    email: emailField,
    password: passwordField,
    passwordConfirmation: z.string().min(1, 'Confirmá la contraseña'),
    acceptedLegal: z.boolean().refine((v) => v, LEGAL_REQUIRED_MESSAGE),
  })
  .refine((data) => data.password === data.passwordConfirmation, {
    message: 'Las contraseñas no coinciden',
    path: ['passwordConfirmation'],
  });

export type RegisterPatientInput = z.infer<typeof registerPatientSchema>;

export type RegisterPatientResponse = {
  message: string;
};
