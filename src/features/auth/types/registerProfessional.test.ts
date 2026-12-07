import { describe, expect, it } from 'vitest';
import { registerProfessionalSchema } from './registerProfessional';

const valid = {
  email: 'pro@test.com',
  password: 'Password1',
  passwordConfirmation: 'Password1',
  firstName: 'Ana',
  lastName: 'García',
  specialtyId: '22222222-2222-4222-8222-222222222222',
  licenseNumber: 'MP-12345',
  dni: '30123456',
  licenseJurisdiction: 'CORDOBA',
  acceptedLegal: true,
};

describe('registerProfessionalSchema', () => {
  it('acepta datos válidos', () => {
    expect(registerProfessionalSchema.safeParse(valid).success).toBe(true);
  });

  describe('DNI y jurisdicción (ENG-243)', () => {
    it('acepta el DNI con puntos y lo deja solo con dígitos', () => {
      const res = registerProfessionalSchema.safeParse({ ...valid, dni: '30.123.456' });
      expect(res.success && res.data.dni).toBe('30123456');
    });

    it('rechaza un DNI que no tiene 7 u 8 dígitos y apunta al campo', () => {
      const res = registerProfessionalSchema.safeParse({ ...valid, dni: '123' });
      expect(res.success).toBe(false);
      if (!res.success) expect(res.error.issues[0]?.path).toEqual(['dni']);
    });

    it('pide elegir la jurisdicción', () => {
      const res = registerProfessionalSchema.safeParse({ ...valid, licenseJurisdiction: '' });
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues[0]?.path).toEqual(['licenseJurisdiction']);
        expect(res.error.issues[0]?.message).toBe('Elegí la jurisdicción que otorgó tu matrícula');
      }
    });
  });

  it('rechaza email con formato inválido', () => {
    const res = registerProfessionalSchema.safeParse({
      ...valid,
      email: 'nope',
    });
    expect(res.success).toBe(false);
  });

  it('rechaza nombre o apellido demasiado cortos', () => {
    expect(registerProfessionalSchema.safeParse({ ...valid, firstName: 'A' }).success).toBe(false);
    expect(registerProfessionalSchema.safeParse({ ...valid, lastName: '' }).success).toBe(false);
  });

  it('rechaza especialidad vacía', () => {
    expect(registerProfessionalSchema.safeParse({ ...valid, specialtyId: '' }).success).toBe(false);
  });

  it('rechaza matrícula con formato inválido', () => {
    expect(registerProfessionalSchema.safeParse({ ...valid, licenseNumber: 'ab' }).success).toBe(
      false,
    );
  });

  it('rechaza confirmación que no coincide y apunta al campo correcto', () => {
    const res = registerProfessionalSchema.safeParse({
      ...valid,
      passwordConfirmation: 'Password2',
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.issues[0]?.path).toContain('passwordConfirmation');
    }
  });

  it('rechaza el registro sin aceptar los textos legales (ENG-140)', () => {
    const res = registerProfessionalSchema.safeParse({ ...valid, acceptedLegal: false });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.issues[0]?.path).toContain('acceptedLegal');
    }
  });
});
