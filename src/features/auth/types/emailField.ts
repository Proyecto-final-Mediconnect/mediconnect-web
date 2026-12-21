import { z } from 'zod';

/**
 * El email de los formularios de cuenta (ENG-303). Vacío no es «formato
 * inválido»: pide lo que falta, igual que «Ingresá tu contraseña».
 */
export const emailField = z.email({
  error: (issue) =>
    typeof issue.input === 'string' && issue.input.trim() === ''
      ? 'Ingresá tu email'
      : 'El email no tiene un formato válido',
});
