import { describe, expect, it } from 'vitest';
import { emailField } from './emailField';

function mensaje(valor: string): string | undefined {
  const r = emailField.safeParse(valor);
  return r.success ? undefined : r.error.issues[0].message;
}

describe('emailField', () => {
  it('test_should_ask_for_email_given_empty_field', () => {
    expect(mensaje('')).toBe('Ingresá tu email');
    expect(mensaje('   ')).toBe('Ingresá tu email');
  });

  it('test_should_report_format_given_malformed_email', () => {
    expect(mensaje('ana')).toBe('El email no tiene un formato válido');
  });

  it('test_should_accept_given_valid_email', () => {
    expect(mensaje('ana@ejemplo.com')).toBeUndefined();
  });
});
